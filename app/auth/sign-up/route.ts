import type { NextRequest } from "next/server";
import { visitorLocale } from "@/i18n/visitor-locale";
import { safeReturnPath, signIn } from "@/lib/auth";

// A plain link starts the sign-in, so it works before any JavaScript has loaded.
// Auth.js answers with a redirect to Keycloak's login page.
export async function GET(request: NextRequest) {
  // The sign-up page, and the account it creates, start in the language the person is using.
  const ui_locales = await visitorLocale();
  await signIn("keycloak", { redirectTo: safeReturnPath(request.nextUrl.searchParams.get("callbackUrl")) }, { prompt: "create", ui_locales });
}
