"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import ui from "@/components/ui.module.css";

/** Signs in and comes back to `returnTo`, or to the page it was clicked on. */
export function SignInLink({ label, returnTo }: { label?: string; returnTo?: string }) {
  const t = useTranslations("Auth");
  const pathname = usePathname();
  const callbackUrl = returnTo ?? pathname;
  // A plain link, not next/link: the route answers with a redirect to Keycloak.
  return (
    <a className={ui.button} href={`/auth/sign-in?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
      {label ?? t("signIn")}
    </a>
  );
}
